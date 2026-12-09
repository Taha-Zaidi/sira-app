import dns from "dns";
import mongoose from "mongoose";
import { DB_NAME } from "../constant.js";

// Yeh Node ke DNS servers ko Google DNS par set karti hai (Atlas "mongodb+srv://" ke liye aksar madadgar).
// Agar aapka network/ISP 8.8.8.8 ko block karta hai to connection atak sakta hai: us surat mein
// yeh 4 lines hata dein (ya apne network ka DNS likhein).
dns.setServers(["8.8.8.8", "8.8.4.4"]);

const connectdb = async () => {
  if (!process.env.MONGODB_URL) {
    console.log("❌ MONGODB_URL .env mein nahi mila (Backend/.env check karein).");
    process.exit(1);
  }

  try {
    console.log("MongoDB se connect ho raha hai... (zyada se zyada 10 second)");
    const connection = await mongoose.connect(`${process.env.MONGODB_URL}/${DB_NAME}`, {
      serverSelectionTimeoutMS: 10000, // pehle 30 second khamoshi rehti thi, ab 10 second mein saaf error
    });
    console.log(`\n Successfully Connected! Host: ${connection.connection.host}`);
  } catch (error) {
    console.log("❌ MongoDB connect nahi hua:", error.message);
    console.log("   Check karein:");
    console.log("   1) .env ka MONGODB_URL sahi hai (aakhir mein '/' nahi hona chahiye)");
    console.log("   2) Internet chal raha hai");
    console.log("   3) MongoDB Atlas > Network Access mein aapka IP whitelisted hai (IP badalta rehta hai)");
    console.log("   4) connectiondb.js ki dns.setServers wali line (8.8.8.8 block ho to hata dein)");
    process.exit(1);
  }
};

export default connectdb;
