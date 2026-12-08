import app from "./src/app.js"
import {connectToDB} from "./config/db.js";

connectToDB()

app.listen(3000,()=>{
    console.log("Auth server is running on port no. 3000")
})