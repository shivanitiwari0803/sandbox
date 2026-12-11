import app from "./src/app.js"
import {connectToDB} from "./config/db.js";
import { connectRabbitMQ } from "./config/mq.js";

connectToDB()

connectRabbitMQ().catch((err) =>
  console.error("RabbitMQ unavailable at startup:", err.message)
);

app.listen(3000,()=>{
    console.log("Auth server is running on port no. 3000")
})