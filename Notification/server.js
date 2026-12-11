import app, { startConsumer } from "./src/app.js";

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Notification service on ${PORT}`));

startConsumer().catch((err) => {
  console.error("Consumer failed to start:", err.message);
  process.exit(1);
});