import { createApp } from './app';

const port = Number(process.env.PORT ?? 4000);
const app = createApp(process.env.ADMIN_DIST, process.env.MOBILE_DIST);
app.listen(port, '0.0.0.0', () => console.info(`FleetLedger listening on port ${port}`));
