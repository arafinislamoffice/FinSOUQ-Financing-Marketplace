import { Router, type IRouter } from "express";
import healthRouter from "./health";
import financingRouter from "./financing";

const router: IRouter = Router();

router.use(healthRouter);
router.use(financingRouter);

export default router;
