import express from "express";
import PingController from "../controllers/ping";
import PlanController from "../controllers/plan";

const router = express.Router();

router.get("/ping", async (_req, res) => {
  const controller = new PingController();
  const response = await controller.getMessage();
  return res.send(response);
});

//TODO: joi validation
//  from:   string like "YYYY-MM-DD"
//  to:     string like "YYYY-MM-DD"
//TODO: error responses with boom error objects
router.post("/plan", async (_req, res) => {
  console.log("POST /plan request body", _req.body);
  try {
    const controller = new PlanController();
    const response = await controller.createPlan(_req.body);
    return res.send(response);
  } catch (e) {
    return res.status(400).json({ error: JSON.stringify(e) })
  }
});

export default router;

