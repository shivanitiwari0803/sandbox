import amqplib from "amqplib";

const QUEUE = "auth_notification_queue";
const RETRY_DELAY_MS = 5000;

let connection = null;
let channel = null;
let connecting = null;

export async function connectRabbitMQ() {
  // Reuse an existing channel or an in-progress connection attempt
  if (channel) return channel;
  if (connecting) return connecting;

  const url = process.env.RABBITMQ_URL;
  if (!url) {
    throw new Error("RABBITMQ_URL is not set");
  }

  connecting = (async () => {
    try {
      connection = await amqplib.connect(url);

      connection.on("error", (err) => {
        console.error("RabbitMQ connection error:", err.message);
      });

      connection.on("close", () => {
        console.error(`RabbitMQ connection closed, retrying in ${RETRY_DELAY_MS / 1000}s`);
        channel = null;
        connection = null;
        setTimeout(() => {
          connectRabbitMQ().catch((err) =>
            console.error("RabbitMQ reconnect failed:", err.message)
          );
        }, RETRY_DELAY_MS);
      });

      const ch = await connection.createChannel();
      ch.on("error", (err) => console.error("RabbitMQ channel error:", err.message));

      await ch.assertQueue(QUEUE, { durable: true });

      channel = ch;
      console.log("RabbitMQ connected successfully");
      return ch;
    } finally {
      connecting = null;
    }
  })();

  return connecting;
}

export async function sendAuthNotification(message) {
  // Lazily connect if startup connection failed or was lost
  const ch = channel || (await connectRabbitMQ());

  ch.sendToQueue(QUEUE, Buffer.from(JSON.stringify(message)), {
    persistent: true,
  });
}