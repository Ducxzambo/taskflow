import { randomUUID } from "node:crypto";
import { emailSender, emailService } from "../src/config/email.js";

if (!emailSender) {
  console.error("Configure the dedicated Gmail sender and enable EMAIL_TRANSPORT=gmail before running this check.");
  process.exitCode = 1;
} else {
  const result = await emailService.send({
    to: emailSender,
    eventId: randomUUID(),
    template: { kind: "delivery-test" },
  });
  console.log(`Gmail smoke check: ${result}`);
  if (result !== "accepted") process.exitCode = 1;
}
