import { Router } from "express";
import {
  loginUser,
  logOutUser,
  registerUser,
} from "../controllers/user.controllers.js";
import { upload } from "../middlewares/multer.middleware.js";
import { verifyJWT } from "../middlewares/auth.middleware.js";

const router = Router();

// Register a new user
// Upload avatar and cover image using Multer
router.route("/register").post(
  upload.fields([
    {
      name: "avatar", // User profile picture
      maxCount: 1, // Allow only one avatar file
    },
    {
      name: "coverImage", // User cover image
      maxCount: 1, // Allow only one cover image
    },
  ]),
  registerUser
);

// Login an existing user
router.route("/login").post(loginUser);

// Secured routes
// verifyJWT checks whether the user is authenticated
// If valid, the request proceeds to the logout controller
router.route("/logout").post(verifyJWT, logOutUser);

// Export the router to use it in the main Express app
export default router;