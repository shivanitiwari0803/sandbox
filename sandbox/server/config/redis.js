import Redis from "ioredis";
import { deletePod } from "../src/kubernetes/pod.js";
import { deleteService } from "../src/kubernetes/service.js";

const redis = new Redis(process.env.REDIS_URL);
const subscriber = new Redis(process.env.REDIS_URL);

export async function createSandboxKey(sandboxId) {
    await redis.set(
        `sandbox:${sandboxId}`,
        JSON.stringify({ status: "active" }),
        "EX",
        120
    );

    console.log(`Sandbox key created: ${sandboxId}`);
}

// Configure Redis expiration notifications
async function initializeSubscriber() {
    try {
        await redis.config("SET", "notify-keyspace-events", "Ex");

        await subscriber.subscribe("__keyevent@0__:expired");

        console.log("Redis expiration subscriber connected");
    } catch (error) {
        console.error("Redis subscriber initialization failed:", error);
    }
}

initializeSubscriber();

subscriber.on("message", async (channel, key) => {
    if (!key.startsWith("sandbox:")) return;

    const sandboxId = key.split(":")[1];

    console.log(`Expired sandbox detected: ${sandboxId}`);

    try {
        await deletePod(sandboxId);
        console.log(`Pod deleted: ${sandboxId}`);
    } catch (error) {
        console.error(`Pod deletion failed: ${sandboxId}`, error.message);
    }

    try {
        await deleteService(sandboxId);
        console.log(`Service deleted: ${sandboxId}`);
    } catch (error) {
        console.error(`Service deletion failed: ${sandboxId}`, error.message);
    }
});

export default { redis, subscriber };
