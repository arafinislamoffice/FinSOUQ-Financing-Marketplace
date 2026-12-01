import { Router, type IRouter } from "express";
import healthRouter from "./health";
import financingRouter from "./financing";
import profilesRouter from "./profiles";
import staffRouter from "./staff";

const router: IRouter = Router();

router.use(healthRouter);
router.use(profilesRouter);
router.use(staffRouter);
router.use(financingRouter);

export default router;
