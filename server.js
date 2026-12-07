import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import compression from 'compression';
import * as api from './server-api.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

app.use(compression());
app.use(express.json());
app.use(express.text());
app.use(express.urlencoded({ extended: true }));

// Handle API requests
async function handleApiRequest(req, res) {
  let action = req.query.action;
  let token = req.query.token;
  let payload = null;

  if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') {
      try { body = JSON.parse(body); } catch {}
    }
    action = body?.action || action;
    token = body?.token || token;
    payload = body?.payload || body;
  }

  const EXPECTED_TOKEN = process.env.API_TOKEN || "TRANTUANDAISIBAFOOD";
  if (!token || token.trim() !== EXPECTED_TOKEN.trim()) {
    return res.status(401).json({ status: "error", message: "Unauthorized: Invalid API token" });
  }

  try {
    let data;
    switch (action) {
      case 'getDataVersion':
        data = await api.getDataVersion();
        break;
      case 'getDashboardData':
        data = await api.getDashboardData();
        break;
      case 'getRevenueSummary':
        data = await api.getRevenueSummary(req.query.filters || payload?.filters);
        break;
      case 'getDiscardNvlSummary':
        data = await api.getDiscardNvlSummary(req.query.filters || payload?.filters);
        break;
      case 'getRevenueRawData':
      case 'getRevenueFoodCostData':
        data = await api.getRevenueRawData(req.query.filters || payload?.filters);
        break;
      case 'getRevenueEstSummary': {
        const estFilters = req.query.filters || payload?.filters || req.query;
        data = await api.getRevenueEstSummary(estFilters);
        break;
      }
      case 'getRevenueEstData': {
        const estFilters = req.query.filters || payload?.filters || req.query;
        data = await api.getRevenueEstData(estFilters);
        break;
      }
      case 'getKeHoachData':
        data = await api.getKeHoachData(req.query.filters || payload?.filters);
        break;
      case 'getWarehouseSummary':
        data = await api.getWarehouseSummary(req.query.filters || payload?.filters);
        break;
      case 'getWarehouseDetail': {
        const detailFilters = req.query.filters || payload?.filters || req.query || payload;
        data = await api.getWarehouseDetail(detailFilters);
        break;
      }
      case 'getWarehouseDashboardData':
        data = await api.getWarehouseDashboardData(req.query.filters || payload?.filters);
        break;
      case 'getMb51GoodsIssue':
      case 'getMb51MaterialDocsDisposal':
      case 'getDisposalDetails':
        data = await api.getMb51GoodsIssue(req.query.filters || payload?.filters);
        break;
      case 'getNutritionDashboardData':
        data = await api.getNutritionDashboardData();
        break;
      case 'getBomDetail': {
        const pCode = req.query.productCode || req.query.material || req.query.code || payload?.productCode || payload?.material || payload?.code;
        const pName = req.query.productName || req.query.name || payload?.productName || payload?.name;
        data = await api.getBomDetail({ productCode: pCode, productName: pName });
        break;
      }
      case 'exportIncidents':
        data = {
          ok: true,
          name: (payload?.tenFile || "AK_SuCo_VanHanh") + ".json",
          downloadUrl: "data:application/json;charset=utf-8," + encodeURIComponent(JSON.stringify(payload?.rows || []))
        };
        break;
      case 'exportKeHoach':
        data = {
          ok: true,
          data: Buffer.from(JSON.stringify(payload?.rows || [], null, 2)).toString('base64'),
          name: (payload?.tenFile || "AK_SoSanhKeHoach") + ".json",
          mimeType: "application/json"
        };
        break;
      case 'exportSiteDailyPivot': {
        const exportParams = payload?.site !== undefined || payload?.rows !== undefined ? payload : (req.body?.payload || req.body || req.query);
        data = await api.exportSiteDailyPivotExcel(exportParams);
        break;
      }
      case 'exportRevEstDailyExcel': {
        const exportParams = payload?.site !== undefined || payload?.rows !== undefined ? payload : (req.body?.payload || req.body || req.query);
        data = await api.exportRevEstDailyExcel(exportParams);
        break;
      }
      default:
        return res.status(404).json({ status: "error", message: `Unknown action: ${action}` });
    }
    if (action === "exportIncidents" || action === "exportKeHoach" || action === "exportSiteDailyPivot" || action === "exportRevEstDailyExcel") {
      res.setHeader("Cache-Control", "no-store");
    } else {
      res.setHeader("Cache-Control", "public, s-maxage=120, stale-while-revalidate=300");
    }
    return res.json({ status: "ok", data });
  } catch (err) {
    console.error("API Error:", err);
    return res.status(500).json({ status: "error", message: err.message });
  }
}

app.all('/api', handleApiRequest);
app.all('/functions/v1/api', handleApiRequest);

// Serve static assets from the current directory
app.use(express.static(__dirname));

// Fallback to index.html for SPA/client-side navigation
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Server running at http://0.0.0.0:${PORT}`);
});
