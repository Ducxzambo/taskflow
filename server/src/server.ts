import { app } from "./app.js";
import { prisma } from "./config/database.js";
import { environment } from "./config/environment.js";

try {
  await prisma.$connect();
  const server = app.listen(environment.PORT, () => {
    console.log(`TaskFlow API listening on port ${environment.PORT}`);
  });

  server.on("close", () => {
    void prisma.$disconnect();
  });
} catch {
  console.error("TaskFlow could not connect to the database");
  await prisma.$disconnect();
  process.exitCode = 1;
}
