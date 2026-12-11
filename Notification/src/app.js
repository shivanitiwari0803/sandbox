import express from "express";
import morgan from "morgan";
import { sendEmail } from "./email.js";
import { connectRabbitMQ, QUEUE } from "./mq.js";

const app = express();

app.use(morgan("dev"));

app.get("/", (req, res) => {
  res.send("notification service");
});

app.get("/_status/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.get("/_status/ready", (req, res) => {
  res.status(200).json({ status: "ready" });
});

export async function startConsumer() {
  const channel = await connectRabbitMQ();
  await channel.prefetch(1);

  await channel.consume(QUEUE, async (msg) => {
    if (msg === null) {
      console.log("Received null message");
      return;
    }

    const messageContent = msg.content.toString();
    console.log("Received message from queue:", messageContent);

    try {
      const { userId, action, timestamp, email } = JSON.parse(messageContent);

      if (!email) throw new Error("Message has no email address");

      const when = new Date(timestamp).toUTCString();
      const subject = "New login to your account";
      const text = `We noticed a ${action} on your account at ${when}. If this wasn't you, please secure your account.`;
      const html = `<p>We noticed a <b>${action}</b> on your account at <b>${when}</b>.</p><p>If this wasn't you, please secure your account.</p>`;

      await sendEmail(email, subject, text, html);
      console.log(`Email sent to ${email} (user ${userId})`);

      channel.ack(msg);
    } catch (error) {
      console.error("Error processing message:", error);
      channel.nack(msg, false, false);
    }
  });

  console.log(`Consuming from ${QUEUE}`);
}

export default app;