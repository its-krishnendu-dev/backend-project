import { v2 as cloudinary } from "cloudinary";
import fs from "fs";

// Configure Cloudinary using environment variables
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

// Upload a local file to Cloudinary
const uploadOnCloudinary = async (localFilePath) => {
  try {
    // If the local file path is missing, return null
    if (!localFilePath) return null;

    // Upload the file to Cloudinary
    const response = await cloudinary.uploader.upload(localFilePath, {
      resource_type: "auto", // Automatically detect image or file type
    });

    // Delete the local file after successful upload
    await fs.promises.unlink(localFilePath);

    // Return Cloudinary's response, including the file URL
    return response;
  } catch (error) {
    // Check whether the local file still exists
    if (localFilePath && fs.existsSync(localFilePath)) {
      // Delete the local file if upload failed
      await fs.promises.unlink(localFilePath);
    }

    // Show the upload error in the terminal
    console.log("Cloudinary upload error:", error.message);

    // Return null if upload fails
    return null;
  }
};

// Export the function to use in other files
export { uploadOnCloudinary };
