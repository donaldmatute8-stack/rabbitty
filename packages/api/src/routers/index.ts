import { router } from "../trpc";
import { posRouter } from "./pos";
import { posTerminalsRouter } from "./posTerminals";
import { posOperatorsRouter } from "./posOperators";
import { kdsRouter } from "./kds";
import { stationsRouter } from "./stations";
import { printersRouter } from "./printers";
import { adminRouter } from "./admin";
import { staffRouter } from "./staff";
import { inventoryRouter } from "./inventory";
import { customerRouter } from "./customer";
import { reservationsRouter } from "./reservations";
import { paymentsRouter } from "./payments";
import { notificationsRouter } from "./notifications";
import { inAppNotificationsRouter } from "./inAppNotifications";
import { printingRouter } from "./printing";
import { webhooksRouter } from "./webhooks";
import { fastapiBridgeRouter } from "./fastapi-bridge";
import { crmRouter } from "./crm";
import { analyticsRouter } from "./analytics";
import { dwellAnalyticsRouter } from "./dwellAnalytics";
import { behaviorRulesRouter } from "./behaviorRules";
import { waitlistRouter } from "./waitlist";
import { suppliersRouter } from "./suppliers";
import { consentsRouter } from "./consents";
import { expensesRouter } from "./expenses";
import { invoicesRouter } from "./invoices";
import { cfdiRouter } from "./cfdi";
import { comanderoRouter } from "./comandero";
import { cateringRouter } from "./catering";
import { pricingRouter } from "./pricing";
import { campaignsRouter } from "./campaigns";
import { membershipsRouter } from "./memberships";
import { reconciliationRouter } from "./reconciliation";
import { loyaltyRouter } from "./loyalty";
import { tableLayoutRouter } from "./tableLayout";
import { settingsRouter } from "./settings";
import { mobileAdminRouter } from "./mobileAdmin";
import { totpRouter } from "./totp";
import { passkeysRouter } from "./passkeys";
import { trustedSessionsRouter } from "./trustedSessions";
import { aiRouter } from "./ai";
import { sandboxRouter } from "./sandbox";
import { cashDropsRouter } from "./cashDrops";
import { cashShiftsRouter } from "./cashShifts";
import { registersRouter } from "./registers";
import { customerChatRouter } from "./customerChat";
import { supportInboxRouter } from "./supportInbox";
import { moodRouter } from "./mood";
import { bunzyRouter } from "./bunzy";
import { bunzyConnectRouter } from "./bunzyConnect";
import { updatesRouter } from "./updates";
import { godRouter } from "./god";
import { uberEatsRouter } from "./uberEats";
import { ratingsRouter } from "./ratings";
import { rabbitChairRouter } from "./rabbitChair";
import { balanceAdjustmentsRouter } from "./balanceAdjustments";
import { roadmapRouter } from "./roadmap";
import "../services/queue";

export const appRouter = router({
  pos: posRouter,
  posTerminals: posTerminalsRouter,
  posOperators: posOperatorsRouter,
  kds: kdsRouter,
  stations: stationsRouter,
  printers: printersRouter,
  admin: adminRouter,
  staff: staffRouter,
  inventory: inventoryRouter,
  customer: customerRouter,
  reservations: reservationsRouter,
  payments: paymentsRouter,
  notifications: notificationsRouter,
  inAppNotifications: inAppNotificationsRouter,
  printing: printingRouter,
  webhooks: webhooksRouter,
  fastapi: fastapiBridgeRouter,
  crm: crmRouter,
  analytics: analyticsRouter,
  dwellAnalytics: dwellAnalyticsRouter,
  behaviorRules: behaviorRulesRouter,
  waitlist: waitlistRouter,
  suppliers: suppliersRouter,
  consents: consentsRouter,
  expenses: expensesRouter,
  invoices: invoicesRouter,
  cfdi: cfdiRouter,
  comandero: comanderoRouter,
  catering: cateringRouter,
  pricing: pricingRouter,
  campaigns: campaignsRouter,
  memberships: membershipsRouter,
  reconciliation: reconciliationRouter,
  loyalty: loyaltyRouter,
  tableLayout: tableLayoutRouter,
  settings: settingsRouter,
  mobileAdmin: mobileAdminRouter,
  totp: totpRouter,
  passkeys: passkeysRouter,
  trustedSessions: trustedSessionsRouter,
  ai: aiRouter,
  sandbox: sandboxRouter,
  cashDrops: cashDropsRouter,
  cashShifts: cashShiftsRouter,
  registers: registersRouter,
  customerChat: customerChatRouter,
  supportInbox: supportInboxRouter,
  mood: moodRouter,
  bunzy: bunzyRouter,
  bunzyConnect: bunzyConnectRouter,
  updates: updatesRouter,
  god: godRouter,
  uberEats: uberEatsRouter,
  ratings: ratingsRouter,
  rabbitChair: rabbitChairRouter,
  balanceAdjustments: balanceAdjustmentsRouter,
  roadmap: roadmapRouter,
});

export type AppRouter = typeof appRouter;
