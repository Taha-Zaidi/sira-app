// .env sab se pehle load hona chahiye.
// ES modules (import) mein SAARE import code se pehle chalte hain, isliye dotenv.config() ko neeche likhna
// kaam nahi karta (app.js jaisi files tab tak .env nahi dekh paati). Is liye yeh import sab se upar rakhein.
import "dotenv/config";
import connectdb from "./db/connectiondb.js";
import { app } from "./app.js";

const PORT = process.env.PORT || 5000;

// connectdb() fail hone par khud message dekar process band kar deta hai
connectdb()
  .then(() => {
    const server = app.listen(PORT, () => {
      console.log(`Server chal raha hai: http://localhost:${PORT}`);
    });

    server.on("error", (err) => {
      if (err.code === "EADDRINUSE") {
        console.log(`❌ Port ${PORT} pehle se kisi aur program ke paas hai.`);
        console.log("   .env mein PORT badlein, ya purana backend (node) process band karein.");
      } else {
        console.log("❌ Server start nahi hua:", err);
      }
      process.exit(1);
    });
  })
  .catch((err) => {
    console.log("❌ Backend start nahi hua:", err);
    process.exit(1);
  });
