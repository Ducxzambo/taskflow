import type { RequestHandler } from "express";
import {
  registerSchema,
  loginSchema,
} from "../validators/authValidator.js";
import {
  getCurrentUser,
  registerUser,
  loginUser,
  EmailAlreadyExistsError,
  InvalidCredentialsError,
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

export const login: RequestHandler = async (
  request,
  response,
  next
) => {
  const result = loginSchema.safeParse(request.body);

  if (!result.success) {
    response.status(400).json({
      success: false,
      message: "Invalid login data",
    });
    return;
  }

  try {
    const data = await loginUser(result.data);

    response.status(200).json({
      success: true,
      message: "Login successful",
      data,
    });
  } catch (error) {
    if (error instanceof InvalidCredentialsError) {
      response.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
      return;
    }

    next(error);
  }
};

export const getMe: RequestHandler = async (request, response) => {
  const userId = request.auth?.userId;
  const user = userId === undefined ? null : await getCurrentUser(userId);

  if (!user) {
    response.set("WWW-Authenticate", "Bearer");
    response.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  response.status(200).json({
    success: true,
    message: "Current user retrieved",
    data: user,
  });
};

export const logout: RequestHandler = (_request, response) => {
  response.status(204).end();
};
