import { ApiError } from "../utils/ApiError";
import { asyncHandler } from "../utils/asyncHandler";
import jwt from "jsonwebtoken";
import { User } from "../models/user.models";

// Middleware to verify the user's access token
export const verifyJWT = asyncHandler(async (req, _, next) => {
  try {
    // Get the access token from cookies or the Authorization header
    const token =
      req.cookies?.accessToken ||
      req.header("Authorization")?.replace("Bearer", "");

    // If no token is provided, the user is not authenticated
    if (!token) {
      throw new ApiError(401, "Unauthorized request");
    }

    // Verify the token using the secret key and decode its payload
    const decodedToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);

    // Find the user using the ID stored in the token
    // Exclude the password and refresh token from the returned user data
    const user = await User.findById(decodedToken?._id).select(
      "-password -refreshToken"
    );

    // If the user does not exist, the access token is invalid
    if (!user) {
      throw new ApiError(401, "Invalid Access Token");
    }

    // Attach the authenticated user to the request object
    // This allows the next middleware or controller to access req.user
    req.user = user;

    // Pass control to the next middleware or route handler
    next();
  } catch (error) {
    // Handle token verification errors and return an unauthorized response
    throw new ApiError(401, error?.message || "Invalid Access Token");
  }
});
