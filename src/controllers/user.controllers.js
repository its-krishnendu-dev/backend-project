import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import { User } from "../models/user.models.js";
import { uploadOnCloudinary } from "../utils/Cloudinary.js";
import { ApiResponse } from "../utils/ApiResponse.js";

// Generate access and refresh tokens for the user
const generateAccessAndRefreshTokens = async (userId) => {
  try {
    // Find the user using their MongoDB ID
    const user = await User.findById(userId);

    if (!user) {
      throw new ApiError(404, "User not found");
    }

    // Generate both tokens using methods defined in the User model
    const accessToken = user.generateAccessToken();
    const refreshToken = user.generateRefreshToken();

    // Save the refresh token in the user's database document
    user.refreshToken = refreshToken;

    // Save without running schema validation
    await user.save({ validateBeforeSave: false });

    // Return both tokens as an object
    return { accessToken, refreshToken };
  } catch (error) {
    // Preserve existing ApiError messages and status codes
    if (error instanceof ApiError) {
      throw error;
    }

    // Handle unexpected token generation errors
    throw new ApiError(
      500,
      "Something went wrong while generating access and refresh tokens"
    );
  }
};

// Register a new user
const registerUser = asyncHandler(async (req, res) => {
  // STEP 1: Get user details from the request body
  const { userName, fullName, email, password } = req.body;

  // STEP 2: Check whether all required fields are provided
  if ([userName, fullName, email, password].some((field) => !field?.trim())) {
    throw new ApiError(400, "All fields are required");
  }

  // STEP 3: Normalize username and email
  const normalizedUserName = userName.trim().toLowerCase();
  const normalizedEmail = email.trim().toLowerCase();

  // STEP 4: Check whether username or email already exists
  const existedUser = await User.findOne({
    $or: [{ userName: normalizedUserName }, { email: normalizedEmail }],
  });

  if (existedUser) {
    throw new ApiError(409, "User with email or username already exists");
  }

  // STEP 5: Get uploaded image paths from local storage
  const avatarLocalPath = req.files?.avatar?.[0]?.path;
  const coverImageLocalPath = req.files?.coverImage?.[0]?.path;

  // STEP 6: Avatar is required
  if (!avatarLocalPath) {
    throw new ApiError(400, "Avatar file is required");
  }

  // STEP 7: Upload avatar to Cloudinary
  const avatar = await uploadOnCloudinary(avatarLocalPath);

  // Upload cover image only if provided
  const coverImage = coverImageLocalPath
    ? await uploadOnCloudinary(coverImageLocalPath)
    : null;

  // STEP 8: Check whether avatar upload succeeded
  if (!avatar) {
    throw new ApiError(400, "Avatar upload failed");
  }

  // STEP 9: Create and save the user in MongoDB
  const user = await User.create({
    fullName: fullName.trim(),
    userName: normalizedUserName,
    email: normalizedEmail,
    password, // Password should be hashed by the User model pre-save hook
    avatar: avatar.url,
    coverImage: coverImage?.url || "",
  });

  // STEP 10: Get the created user without sensitive fields
  const createdUser = await User.findById(user._id).select(
    "-password -refreshToken"
  );

  // STEP 11: Verify that the user was created successfully
  if (!createdUser) {
    throw new ApiError(500, "Something went wrong while registering the user");
  }

  // STEP 12: Send the registration success response
  return res
    .status(201)
    .json(new ApiResponse(201, createdUser, "User registered successfully"));
});

// Login an existing user
const loginUser = asyncHandler(async (req, res) => {
  // Get login details from the request body
  const { email, password, userName } = req.body;

  // Allow login using either username or email
  const loginIdentifier = (userName || email)?.trim().toLowerCase();

  // Check whether login identifier and password are provided
  if (!loginIdentifier || !password) {
    throw new ApiError(400, "Username/email and password are required");
  }

  // Find the user using username or email
  const user = await User.findOne({
    $or: [{ userName: loginIdentifier }, { email: loginIdentifier }],
  });

  // Return a generic error if user does not exist
  if (!user) {
    throw new ApiError(401, "Invalid username/email or password");
  }

  // Compare entered password with the stored hashed password
  const isPasswordValid = await user.isPasswordCorrect(password);

  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid username/email or password");
  }

  // Generate access and refresh tokens
  const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(
    user._id
  );

  // Get user details without password and refresh token
  const loggedInUser = await User.findById(user._id).select(
    "-password -refreshToken"
  );

  // Configure cookie security options
  const options = {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "strict",
    path: "/",
  };

  // Send tokens through HTTP-only cookies
  return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(
      new ApiResponse(
        200,
        {
          user: loggedInUser,
        },
        "User logged in successfully"
      )
    );
});


// LogOut a User
const logOutUser = asyncHandler(async (req, res) => {
  // Remove the user's refresh token from the database
  // req.user is available because verifyJWT runs before this controller
  await User.findByIdAndUpdate(
    req.user._id,
    {
      $set: {
        refreshToken: undefined,
      },
    },
    {
      new: true, // Return the updated user document
    }
  );

  // Configure cookie options for clearing authentication cookies
  const options = {
    httpOnly: true, // Prevent JavaScript from accessing the cookies
    secure: process.env.NODE_ENV === "production", // Use HTTPS in production
    sameSite: "strict", // Prevent cookies from being sent with cross-site requests
    path: "/", // Make the cookies available across the entire website
  };

  // Clear the access and refresh token cookies from the user's browser
  // Send a success response after logout is completed
  return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(new ApiResponse(200, {}, "User Logged Out Successfully"));
});

export { registerUser, loginUser, logOutUser };
