import amqplib from "amqplib";

export const QUEUE = "auth_notification_queue";

const MAX_ATTEMPTS = 10;
const RETRY_DELAY_MS = 3000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export async function connectRabbitMQ() {
  const url = process.env.RABBITMQ_URL;
  if (!url) {
    throw new Error("RABBITMQ_URL is not set");
  }

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      const connection = await amqplib.connect(url);

      connection.on("error", (err) =>
        console.error("RabbitMQ connection error:", err.message)
      );
      // Exit so Kubernetes restarts the pod and the consumer re-attaches
      connection.on("close", () => {
        console.error("RabbitMQ connection closed, exiting");
        process.exit(1);
      });

      const channel = await connection.createChannel();
      await channel.assertQueue(QUEUE, { durable: true });

      console.log("RabbitMQ connected successfully");
      return channel;
    } catch (err) {
      console.error(
        `RabbitMQ connect attempt ${attempt}/${MAX_ATTEMPTS} failed: ${err.message}`
      );
      if (attempt === MAX_ATTEMPTS) throw err;
      await sleep(RETRY_DELAY_MS);
    }
  }
}