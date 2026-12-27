-- =========================================================================
-- A.KITCHEN OPERATIONS DASHBOARD - LEVEL 2 OPTIMIZATION (V2 - FAST)
-- Warehouse Summary RPC: Single-scan materialized CTEs in PostgreSQL
-- Reduces Warehouse tab cold-load from ~8.5s to < 1s (1 RPC call)
-- =========================================================================

CREATE INDEX IF NOT EXISTS idx_mb51_mat_docs_date_site_sloc
  ON mb51_material_docs (posting_date, site, stor_loc);

CREATE OR REPLACE FUNCTION public.get_warehouse_summary_rpc(
  p_from DATE DEFAULT NULL,
  p_to DATE DEFAULT NULL,
  p_sites TEXT[] DEFAULT NULL,
  p_slocs TEXT[] DEFAULT NULL,
  p_include_dormant BOOLEAN DEFAULT FALSE
)
RETURNS JSONB
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
WITH classified AS MATERIALIZED (
  SELECT
    TRIM(COALESCE(material, '')) AS mat,
    NULLIF(TRIM(COALESCE(material_desc, '')), '') AS material_desc,
    COALESCE(site, '') AS site,
    COALESCE(NULLIF(TRIM(site_name), ''), COALESCE(site, '')) AS site_name,
    COALESCE(NULLIF(UPPER(TRIM(stor_loc)), ''), 'KL01') AS sloc,
    CASE COALESCE(NULLIF(UPPER(TRIM(stor_loc)), ''), 'KL01')
      WHEN 'RL01' THEN 'hang_hoa' WHEN 'KL01' THEN 'hang_hoa'
      WHEN 'RL02' THEN 'vtth'     WHEN 'KL02' THEN 'vtth'
      WHEN 'RL03' THEN 'ccdc_xd'  WHEN 'KL03' THEN 'ccdc_xd'
      WHEN 'RL04' THEN 'cap_dong' WHEN 'KL04' THEN 'cap_dong'
      WHEN 'RL05' THEN 'tra_hang' WHEN 'KL05' THEN 'tra_hang'
      ELSE COALESCE(NULLIF(UPPER(TRIM(stor_loc)), ''), 'KL01')
    END AS sloc_grp,
    posting_date,
    UPPER(TRIM(COALESCE(mov_type, ''))) AS mvt,
    COALESCE(NULLIF(TRIM(mov_text_vi), ''), '') AS mov_text_vi,
    COALESCE(NULLIF(TRIM(nhom_hang), ''), '') AS nhom_hang,
    COALESCE(NULLIF(TRIM(nganh_hang), ''), '') AS nganh_hang,
    COALESCE(NULLIF(TRIM(entry_unit), ''), 'Kg') AS uom,
    CASE
      WHEN UPPER(TRIM(COALESCE(mov_type, ''))) = '351' AND COALESCE(quantity, 0) > 0 THEN -COALESCE(quantity, 0)
      WHEN UPPER(TRIM(COALESCE(mov_type, ''))) = '352' AND COALESCE(quantity, 0) < 0 THEN ABS(COALESCE(quantity, 0))
      ELSE COALESCE(quantity, 0)
    END::DOUBLE PRECISION AS qty,
    CASE
      WHEN UPPER(TRIM(COALESCE(mov_type, ''))) = '351' AND COALESCE(quantity, 0) > 0 THEN -ABS(COALESCE(amount_lc, 0))
      WHEN UPPER(TRIM(COALESCE(mov_type, ''))) = '352' AND COALESCE(quantity, 0) < 0 THEN ABS(COALESCE(amount_lc, 0))
      ELSE COALESCE(amount_lc, 0)
    END::DOUBLE PRECISION AS amt,
    (p_from IS NULL OR posting_date >= p_from) AND (p_to IS NULL OR posting_date <= p_to) AS is_period,
    (p_from IS NOT NULL AND posting_date < p_from) AS is_prior,
    (UPPER(TRIM(COALESCE(mov_type, ''))) IN ('261','262')
      OR UPPER(TRIM(COALESCE(mov_type, ''))) LIKE '261 %'
      OR UPPER(TRIM(COALESCE(mov_type, ''))) LIKE '262 %'
      OR UPPER(TRIM(COALESCE(mov_type, ''))) LIKE '261-%'
      OR UPPER(TRIM(COALESCE(mov_type, ''))) LIKE '262-%') AS is_prod,
    (UPPER(TRIM(COALESCE(mov_type, ''))) IN ('351','352','301','302','309','310','311','312','313','314','321','322','343','411','687','688')) AS is_transfer,
    (UPPER(TRIM(COALESCE(mov_type, ''))) IN ('551','553','555','89C')) AS is_disposal
  FROM public.mb51_material_docs
  WHERE (p_to IS NULL OR posting_date <= p_to)
    AND (p_sites IS NULL OR cardinality(p_sites) = 0 OR site = ANY(p_sites))
    AND (p_slocs IS NULL OR cardinality(p_slocs) = 0 OR UPPER(TRIM(COALESCE(stor_loc, 'KL01'))) = ANY(p_slocs))
),
-- Single scan over issue rows -> aggregate at (is_period, is_prod, mat, site, sloc_grp)
issue_agg AS MATERIALIZED (
  SELECT
    is_period,
    is_prod,
    mat,
    site,
    sloc_grp,
    SUM(ABS(amt)) AS sum_amt,
    SUM(ABS(qty)) AS sum_qty
  FROM classified
  WHERE qty < 0 AND NOT is_disposal AND amt <> 0
  GROUP BY is_period, is_prod, mat, site, sloc_grp
),
-- Roll up issue_agg into compact lookup maps (tiny: only a few thousand rows total)
px_sloc AS MATERIALIZED (
  SELECT
    mat, site, sloc_grp,
    ROUND(SUM(sum_amt) FILTER (WHERE is_period AND NOT is_prod) / NULLIF(SUM(sum_qty) FILTER (WHERE is_period AND NOT is_prod), 0)) AS p_reg,
    ROUND(SUM(sum_amt) FILTER (WHERE NOT is_period AND NOT is_prod) / NULLIF(SUM(sum_qty) FILTER (WHERE NOT is_period AND NOT is_prod), 0)) AS pr_reg
  FROM issue_agg
  GROUP BY mat, site, sloc_grp
),
px_site AS MATERIALIZED (
  SELECT
    mat, site,
    ROUND(SUM(sum_amt) FILTER (WHERE is_period AND NOT is_prod) / NULLIF(SUM(sum_qty) FILTER (WHERE is_period AND NOT is_prod), 0)) AS p_reg,
    ROUND(SUM(sum_amt) FILTER (WHERE NOT is_period AND NOT is_prod) / NULLIF(SUM(sum_qty) FILTER (WHERE NOT is_period AND NOT is_prod), 0)) AS pr_reg,
    ROUND(SUM(sum_amt) FILTER (WHERE is_period AND is_prod) / NULLIF(SUM(sum_qty) FILTER (WHERE is_period AND is_prod), 0)) AS p_fb,
    ROUND(SUM(sum_amt) FILTER (WHERE NOT is_period AND is_prod) / NULLIF(SUM(sum_qty) FILTER (WHERE NOT is_period AND is_prod), 0)) AS pr_fb
  FROM issue_agg
  GROUP BY mat, site
),
px_mat AS MATERIALIZED (
  SELECT
    mat,
    ROUND(SUM(sum_amt) FILTER (WHERE is_period AND NOT is_prod) / NULLIF(SUM(sum_qty) FILTER (WHERE is_period AND NOT is_prod), 0)) AS p_reg,
    ROUND(SUM(sum_amt) FILTER (WHERE NOT is_period AND NOT is_prod) / NULLIF(SUM(sum_qty) FILTER (WHERE NOT is_period AND NOT is_prod), 0)) AS pr_reg,
    ROUND(SUM(sum_amt) FILTER (WHERE is_period AND is_prod) / NULLIF(SUM(sum_qty) FILTER (WHERE is_period AND is_prod), 0)) AS p_fb,
    ROUND(SUM(sum_amt) FILTER (WHERE NOT is_period AND is_prod) / NULLIF(SUM(sum_qty) FILTER (WHERE NOT is_period AND is_prod), 0)) AS pr_fb
  FROM issue_agg
  GROUP BY mat
),
-- Pre-aggregate by (site, mat, sloc) for non-zero-receipt rows + separately enrich only zero-amount receipts
zero_receipts AS (
  SELECT
    c.site, c.mat, c.sloc, c.posting_date, c.mvt, c.mov_text_vi, c.site_name,
    c.nhom_hang, c.nganh_hang, c.uom, c.qty, c.is_period, c.is_prior, c.is_prod, c.is_transfer,
    CASE
      WHEN c.is_period THEN COALESCE(
        ROUND(COALESCE(psl.p_reg, psi.p_reg, pm.p_reg, psl.pr_reg, psi.pr_reg, pm.pr_reg, psi.p_fb, pm.p_fb, psi.pr_fb, pm.pr_fb, 0) * ABS(c.qty)),
        0
      )
      ELSE COALESCE(
        ROUND(COALESCE(psl.pr_reg, psi.pr_reg, pm.pr_reg, psl.p_reg, psi.p_reg, pm.p_reg, psi.pr_fb, pm.pr_fb, psi.p_fb, pm.p_fb, 0) * ABS(c.qty)),
        0
      )
    END AS eff_amt
  FROM classified c
  LEFT JOIN px_sloc psl ON psl.mat = c.mat AND psl.site = c.site AND psl.sloc_grp = c.sloc_grp
  LEFT JOIN px_site psi ON psi.mat = c.mat AND psi.site = c.site
  LEFT JOIN px_mat  pm  ON pm.mat  = c.mat
  WHERE c.qty > 0 AND c.amt = 0
),
all_rows AS MATERIALIZED (
  SELECT
    site, mat, sloc, posting_date, mvt, mov_text_vi, site_name,
    nhom_hang, nganh_hang, uom, qty, amt AS eff_amt, is_period, is_prior, is_prod, is_transfer
  FROM classified
  WHERE NOT (qty > 0 AND amt = 0)
  UNION ALL
  SELECT
    site, mat, sloc, posting_date, mvt, mov_text_vi, site_name,
    nhom_hang, nganh_hang, uom, qty, eff_amt, is_period, is_prior, is_prod, is_transfer
  FROM zero_receipts
),
mat_meta AS (
  SELECT
    mat,
    MAX(material_desc) FILTER (WHERE material_desc IS NOT NULL AND material_desc <> mat) AS best_desc,
    MAX(uom) AS best_uom,
    MAX(COALESCE(NULLIF(nhom_hang, ''), NULLIF(nganh_hang, ''))) AS best_cat
  FROM classified
  GROUP BY mat
),
mat_price AS (
  SELECT DISTINCT ON (mat)
    mat,
    ROUND(ABS(eff_amt) / ABS(qty)) AS latest_price
  FROM all_rows
  WHERE qty <> 0 AND eff_amt <> 0
  ORDER BY mat, posting_date DESC
),
by_sloc AS (
  SELECT
    site,
    mat,
    sloc,
    SUM(CASE WHEN is_prior THEN qty ELSE 0 END) AS sb,
    SUM(CASE WHEN is_prior THEN eff_amt ELSE 0 END) AS sbv,
    SUM(CASE WHEN is_period AND qty >= 0 THEN qty ELSE 0 END) AS r,
    SUM(CASE WHEN is_period AND qty >= 0 THEN ABS(eff_amt) ELSE 0 END) AS rv,
    SUM(CASE WHEN is_period AND qty < 0 THEN qty ELSE 0 END) AS i,
    SUM(CASE WHEN is_period AND qty < 0 THEN ABS(qty) ELSE 0 END) AS ia,
    SUM(CASE WHEN is_period AND qty < 0 THEN ABS(eff_amt) ELSE 0 END) AS iv,
    COUNT(*) FILTER (WHERE is_period) AS dc,
    SUM(CASE WHEN is_prior AND NOT is_prod AND NOT is_transfer THEN qty ELSE 0 END) AS ksb,
    SUM(CASE WHEN is_prior AND NOT is_prod AND NOT is_transfer THEN eff_amt ELSE 0 END) AS ksbv,
    SUM(CASE WHEN is_period AND NOT is_prod AND NOT is_transfer AND qty >= 0 THEN qty ELSE 0 END) AS kr,
    SUM(CASE WHEN is_period AND NOT is_prod AND NOT is_transfer AND qty >= 0 THEN ABS(eff_amt) ELSE 0 END) AS krv,
    SUM(CASE WHEN is_period AND NOT is_prod AND NOT is_transfer AND qty < 0 THEN qty ELSE 0 END) AS ki,
    SUM(CASE WHEN is_period AND NOT is_prod AND NOT is_transfer AND qty < 0 THEN ABS(qty) ELSE 0 END) AS kia,
    SUM(CASE WHEN is_period AND NOT is_prod AND NOT is_transfer AND qty < 0 THEN ABS(eff_amt) ELSE 0 END) AS kiv,
    COUNT(*) FILTER (WHERE is_period AND NOT is_prod AND NOT is_transfer) AS kdc
  FROM all_rows
  GROUP BY site, mat, sloc
),
sloc_json AS (
  SELECT
    site,
    mat,
    JSONB_OBJECT_AGG(
      sloc,
      JSONB_BUILD_OBJECT(
        'sb', sb, 'sbv', sbv, 'r', r, 'rv', rv, 'i', i, 'ia', ia, 'iv', iv, 'dc', dc,
        'ksb', ksb, 'ksbv', ksbv, 'kr', kr, 'krv', krv, 'ki', ki, 'kia', kia, 'kiv', kiv, 'kdc', kdc
      )
    ) AS sloc_breakdown,
    ARRAY_AGG(sloc ORDER BY sloc) FILTER (WHERE dc > 0 OR (p_include_dormant AND sb <> 0)) AS slocs,
    SUM(sb) AS stock_begin,
    SUM(sbv) AS stock_begin_val,
    SUM(r) AS receipts,
    SUM(rv) AS receipts_val,
    SUM(i) AS issues,
    SUM(ia) AS issues_abs,
    SUM(iv) AS issues_val,
    SUM(dc) AS doc_count,
    SUM(ksb) AS kpi_stock_begin,
    SUM(ksbv) AS kpi_stock_begin_val,
    SUM(kr) AS kpi_receipts,
    SUM(krv) AS kpi_receipts_val,
    SUM(ki) AS kpi_issues,
    SUM(kia) AS kpi_issues_abs,
    SUM(kiv) AS kpi_issues_val,
    SUM(kdc) AS kpi_doc_count
  FROM by_sloc
  GROUP BY site, mat
),
period_rows AS MATERIALIZED (
  SELECT
    site, mat, sloc, posting_date, mvt, mov_text_vi, site_name, uom, qty, eff_amt,
    COALESCE(NULLIF(nhom_hang, ''), NULLIF(nganh_hang, ''), 'Chưa phân loại') AS category,
    CASE
      WHEN LOWER(nganh_hang) LIKE '%thành phẩm%' OR LOWER(nhom_hang) LIKE '%thành phẩm%' OR LOWER(nganh_hang) LIKE '%nhà hàng%' THEN 'Thành phẩm'
      WHEN LOWER(nganh_hang) LIKE '%sơ chế%' OR LOWER(nganh_hang) LIKE '%chế biến%' OR LOWER(nganh_hang) LIKE '%nvl%' OR LOWER(nganh_hang) LIKE '%rau%' OR LOWER(nganh_hang) LIKE '%thịt%' OR LOWER(nganh_hang) LIKE '%trứng%' OR LOWER(nganh_hang) LIKE '%khô%' OR LOWER(nganh_hang) LIKE '%đồ uống%' THEN 'Bán thành phẩm - NVL'
      WHEN nganh_hang <> '' THEN nganh_hang
      ELSE 'Khác / Chưa phân loại'
    END AS item_type
  FROM all_rows
  WHERE is_period
),
item_meta AS (
  SELECT
    site,
    mat,
    MAX(site_name) AS period_site_name,
    MAX(category) AS period_cat,
    MAX(uom) AS period_uom,
    MAX(item_type) AS period_type,
    ARRAY_AGG(DISTINCT item_type) AS period_types
  FROM period_rows
  GROUP BY site, mat
),
final_items AS (
  SELECT
    s.mat AS code,
    COALESCE(mm.best_desc, s.mat) AS name,
    COALESCE(im.period_cat, mm.best_cat, 'Chưa phân loại') AS category,
    COALESCE(im.period_uom, mm.best_uom, 'Kg') AS uom,
    COALESCE(im.period_type, 'Khác / Chưa phân loại') AS type,
    COALESCE(im.period_types, ARRAY['Khác / Chưa phân loại']) AS types,
    COALESCE(s.slocs, ARRAY[]::TEXT[]) AS slocs,
    s.sloc_breakdown,
    s.site,
    COALESCE(im.period_site_name, s.site) AS site_name,
    s.stock_begin,
    s.stock_begin_val,
    s.receipts,
    s.receipts_val,
    s.issues,
    s.issues_abs,
    s.issues_val,
    s.doc_count,
    s.kpi_stock_begin,
    s.kpi_stock_begin_val,
    s.kpi_receipts,
    s.kpi_receipts_val,
    s.kpi_issues,
    s.kpi_issues_abs,
    s.kpi_issues_val,
    s.kpi_doc_count,
    COALESCE(mp.latest_price, 0) AS latest_price
  FROM sloc_json s
  LEFT JOIN item_meta im ON im.site = s.site AND im.mat = s.mat
  LEFT JOIN mat_meta mm ON mm.mat = s.mat
  LEFT JOIN mat_price mp ON mp.mat = s.mat
  WHERE p_include_dormant OR s.doc_count > 0 OR s.receipts <> 0 OR s.issues_abs <> 0
),
summary_tx AS (
  SELECT
    TO_CHAR(posting_date, 'YYYY-MM-DD') AS date,
    sloc,
    mvt,
    MAX(CASE WHEN mov_text_vi <> '' THEN mvt || ' · ' || mov_text_vi ELSE 'MVT ' || mvt END) AS mvt_label,
    site,
    MAX(site_name) AS site_name,
    MAX(category) AS category,
    MAX(item_type) AS type,
    SUM(qty) AS qty,
    SUM(eff_amt) AS value,
    COUNT(*) AS count
  FROM period_rows
  GROUP BY posting_date, sloc, mvt, site
),
period_stats AS (
  SELECT
    TO_CHAR(MIN(posting_date), 'YYYY-MM-DD') AS min_date,
    TO_CHAR(MAX(posting_date), 'YYYY-MM-DD') AS max_date,
    COUNT(*) AS total_tx_count,
    (ARRAY_AGG(site ORDER BY posting_date ASC) FILTER (WHERE site <> ''))[1] AS first_site,
    (ARRAY_AGG(site_name ORDER BY posting_date ASC) FILTER (WHERE site_name <> ''))[1] AS first_site_name
  FROM period_rows
)
SELECT JSONB_BUILD_OBJECT(
  'items', COALESCE((SELECT JSONB_AGG(TO_JSONB(fi)) FROM final_items fi), '[]'::JSONB),
  'transactions', COALESCE((SELECT JSONB_AGG(TO_JSONB(st)) FROM summary_tx st), '[]'::JSONB),
  'totalTransactions', COALESCE((SELECT total_tx_count FROM period_stats), 0),
  'min_date', COALESCE((SELECT min_date FROM period_stats), ''),
  'max_date', COALESCE((SELECT max_date FROM period_stats), ''),
  'first_site', COALESCE((SELECT first_site FROM period_stats), 'K500'),
  'first_site_name', COALESCE((SELECT first_site_name FROM period_stats), 'MB A Kitchen Hòa Bình')
);
$$;

GRANT EXECUTE ON FUNCTION public.get_warehouse_summary_rpc(DATE, DATE, TEXT[], TEXT[], BOOLEAN)
  TO anon, authenticated, service_role;
