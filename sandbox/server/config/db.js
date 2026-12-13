import mongoose from "mongoose";

const connectToDB = async ()=>{
    try{
        await mongoose.connect(process.env.MONGO_URI)
        console.log("mongoDB connected")
    } catch (err){
        console.error("mongo connection error",err)
        process.exit(1)
    }
}

export default connectToDB