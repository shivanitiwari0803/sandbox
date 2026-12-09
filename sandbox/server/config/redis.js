import Redis from "ioredis"
import { deletePod } from "../src/kubernetes/pod.js";
import { deleteService } from "../src/kubernetes/service.js";

const redis = new Redis(process.env.REDIS_URL);
const subscriber = new Redis(process.env.REDIS_URL)

export async function createSandboxKey(sandboxId){
    await redis.set(`sandbox:${sandboxId}`, JSON.stringify({
        status: 'active'
    }), "EX",120)
}

subscriber.config("SET", 'notify-keyspace-events',"Ex")

subscriber.subscribe('__keyevents@0__:expired')

subscriber.on('message',async(channel,key)=>{
    console.log(`key expired : ${key}`)

    const sandboxId= key.split(":")[1]

    await deletePod(sandboxId)
    await deleteService(sandboxId)
})

export default { redis, subscriber }