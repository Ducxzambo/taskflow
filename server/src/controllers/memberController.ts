import type { RequestHandler } from "express";
import { z } from "zod";
import { addMember, listMembers, removeMember } from "../services/memberService.js";
import { idParam } from "../validators/projectValidator.js";

const memberInput = z.strictObject({ email: z.string().trim().toLowerCase().max(254).pipe(z.email()) });

export const listProjectMembers: RequestHandler = async (request, response) => {
  const project = idParam.safeParse(request.params.projectId);
  if (!project.success) {
    response.status(400).json({ success: false, message: "Invalid project ID" });
    return;
  }
  const data = await listMembers(project.data, request.auth!.userId);
  if (data === null) {
    response.status(404).json({ success: false, message: "Project not found" });
    return;
  }
  response.json({ success: true, data });
};

export const addProjectMember: RequestHandler = async (request, response) => {
  const project = idParam.safeParse(request.params.projectId);
  const input = memberInput.safeParse(request.body);
  if (!project.success || !input.success) {
    response.status(400).json({ success: false, message: "Enter a valid email and project ID" });
    return;
  }
  const result = await addMember(project.data, request.auth!.userId, input.data.email);
  switch (result.code) {
    case "created": response.status(201).json({ success: true, data: result.member }); return;
    case "project": response.status(404).json({ success: false, message: "Project not found" }); return;
    case "user": response.status(404).json({ success: false, message: "No active account matches that email" }); return;
    case "duplicate": response.status(409).json({ success: false, message: "This user is already a member" }); return;
    case "changed": response.status(409).json({ success: false, message: "Project membership changed. Try again." }); return;
  }
};

export const removeProjectMember: RequestHandler = async (request, response) => {
  const project = idParam.safeParse(request.params.projectId);
  const member = idParam.safeParse(request.params.userId);
  if (!project.success || !member.success) {
    response.status(400).json({ success: false, message: "Invalid project or member ID" });
    return;
  }
  const result = await removeMember(project.data, request.auth!.userId, member.data);
  switch (result) {
    case "removed": response.status(204).end(); return;
    case "project": response.status(404).json({ success: false, message: "Project not found" }); return;
    case "member": response.status(404).json({ success: false, message: "Member not found" }); return;
    case "owner": response.status(400).json({ success: false, message: "The Owner cannot be removed" }); return;
    case "changed": response.status(409).json({ success: false, message: "Project membership changed. Try again." }); return;
  }
};
