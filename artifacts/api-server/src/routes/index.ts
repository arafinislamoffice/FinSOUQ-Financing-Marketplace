import { Router, type IRouter } from "express";
import healthRouter from "./health";
import financingRouter from "./financing";
import profilesRouter from "./profiles";
import staffRouter from "./staff";
import financiersRouter from "./financiers";
import matchingRouter from "./matching";
import referralsRouter from "./referrals";
import advantageRouter from "./advantage";

const router: IRouter = Router();

router.use(healthRouter);
router.use(profilesRouter);
router.use(staffRouter);
router.use(financingRouter);
router.use(financiersRouter);
router.use(matchingRouter);
router.use(referralsRouter);
router.use(advantageRouter);

export default router;
