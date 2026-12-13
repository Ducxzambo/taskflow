import { z } from "zod";

const actionToken = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/);
const taskTitle = z.string().trim().min(1).max(250);

export const emailTemplateSchema = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("verify-email"), token: actionToken }),
  z.strictObject({ kind: z.literal("reset-password"), token: actionToken }),
  z.strictObject({ kind: z.literal("password-reset-complete") }),
  z.strictObject({ kind: z.literal("password-changed") }),
  z.strictObject({ kind: z.literal("account-security"), event: z.enum(["new-sign-in", "sessions-revoked"]) }),
  z.strictObject({ kind: z.literal("task-assigned"), taskTitle }),
  z.strictObject({ kind: z.literal("task-cancelled"), taskTitle }),
  z.strictObject({ kind: z.literal("delivery-test") }),
]);

type EmailTemplate = z.infer<typeof emailTemplateSchema>;
type TemplateContent = {
  subject: string;
  paragraphs: string[];
  action?: { label: string; url: URL };
};

function actionLink(origin: URL, path: string, token: string) {
  const url = new URL(path, origin);
  url.hash = new URLSearchParams({ token }).toString();
  return url;
}

function contentFor(template: EmailTemplate, origin: URL): TemplateContent {
  switch (template.kind) {
    case "verify-email":
      return {
        subject: "Xác minh email TaskFlow",
        paragraphs: [
          "Xác minh địa chỉ email để hoàn tất đăng ký tài khoản TaskFlow.",
          "Nếu bạn không tạo tài khoản, bạn có thể bỏ qua email này.",
        ],
        action: { label: "Xác minh email", url: actionLink(origin, "/verify-email", template.token) },
      };
    case "reset-password":
      return {
        subject: "Đặt lại mật khẩu TaskFlow",
        paragraphs: [
          "TaskFlow đã nhận được yêu cầu đặt lại mật khẩu. Liên kết có hiệu lực trong 15 phút và chỉ dùng được một lần.",
          "Nếu bạn không yêu cầu đặt lại mật khẩu, bạn có thể bỏ qua email này.",
        ],
        action: { label: "Đặt lại mật khẩu", url: actionLink(origin, "/reset-password", template.token) },
      };
    case "password-reset-complete":
      return {
        subject: "Đã đặt lại mật khẩu TaskFlow",
        paragraphs: [
          "Mật khẩu tài khoản TaskFlow của bạn đã được đặt lại và các phiên đăng nhập cũ đã bị thu hồi.",
          "Nếu bạn không thực hiện thay đổi này, hãy liên hệ quản trị viên TaskFlow.",
        ],
      };
    case "password-changed":
      return {
        subject: "Mật khẩu TaskFlow đã đổi",
        paragraphs: [
          "Mật khẩu tài khoản TaskFlow của bạn vừa được cập nhật và các phiên đăng nhập cũ đã bị thu hồi.",
          "Nếu bạn không thực hiện thay đổi này, hãy liên hệ quản trị viên TaskFlow.",
        ],
      };
    case "account-security":
      return {
        subject: "Thông báo bảo mật TaskFlow",
        paragraphs: [
          template.event === "new-sign-in"
            ? "TaskFlow ghi nhận một phiên đăng nhập mới vào tài khoản của bạn."
            : "Một hoặc nhiều phiên đăng nhập của tài khoản TaskFlow đã bị thu hồi.",
          "Nếu bạn không nhận ra hoạt động này, hãy liên hệ quản trị viên TaskFlow.",
        ],
        action: { label: "Xem tài khoản", url: new URL("/account", origin) },
      };
    case "task-assigned":
      return {
        subject: "Bạn được giao công việc",
        paragraphs: [`Bạn vừa được giao công việc “${template.taskTitle}”.`],
        action: { label: "Xem việc của tôi", url: new URL("/tasks/me", origin) },
      };
    case "task-cancelled":
      return {
        subject: "Công việc TaskFlow đã hủy",
        paragraphs: [`Công việc “${template.taskTitle}” đã bị hủy.`],
      };
    case "delivery-test":
      return {
        subject: "Kiểm tra email TaskFlow",
        paragraphs: ["Email kiểm tra này xác nhận TaskFlow đã kết nối được với dịch vụ gửi Gmail."],
      };
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
    return entities[character];
  });
}

export function renderEmail(template: EmailTemplate, origin: URL) {
  const { subject, paragraphs, action } = contentFor(template, origin);
  const footer = "Đây là email tự động từ TaskFlow.";
  const text = ["TaskFlow", subject, ...paragraphs, ...(action ? [`${action.label}: ${action.url.href}`] : []), footer].join("\n\n");
  const button = action
    ? `<p style="margin:24px 0 0"><a style="display:inline-block;padding:12px 20px;background:#554dc5;color:#fff;border-radius:8px;text-decoration:none;font-weight:bold" href="${escapeHtml(action.url.href)}">${escapeHtml(action.label)}</a></p>`
    : "";
  const html = `<!doctype html>
<html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;background:#f7f8fb;color:#242736;font:16px/1.6 Arial,sans-serif">
  <div style="margin:0 auto;padding:24px 16px;max-width:560px">
    <div style="background:#fff;border:1px solid #e3e6ee;border-radius:13px;padding:24px;overflow-wrap:anywhere">
      <p style="margin:0 0 14px;color:#554dc5;font-size:19px;font-weight:bold">TaskFlow</p>
      <h1 style="margin:0 0 16px;font-size:24px;line-height:1.3">${escapeHtml(subject)}</h1>
      ${paragraphs.map((paragraph) => `<p style="margin:0 0 12px">${escapeHtml(paragraph)}</p>`).join("\n")}
      ${button}
    </div>
    <p style="margin:16px 0 0;color:#657086;font-size:13px">${footer}</p>
  </div>
</body></html>`;
  return { subject, text, html };
}
