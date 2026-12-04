import type { RequestHandler } from "express";
import { registerSchema } from "../validators/authValidator.js";
import {
  registerUser,
  EmailAlreadyExistsError,
} from "../services/authService.js";

export const register: RequestHandler = async (
  request,
  response,
  next
) => {
  const result = registerSchema.safeParse(request.body);

  if (!result.success) {
    response.status(400).json({
      success: false,
      message: "Invalid registration data",
    });
    return;
  }

  try {
    const user = await registerUser(result.data);

    response.status(201).json({
      success: true,
      message: "Registration successful",
      data: user,
    });
  } catch (error) {
    if (error instanceof EmailAlreadyExistsError) {
      response.status(409).json({
        success: false,
        message: "Email already exists",
      });
      return;
    }

    next(error);
  }
};