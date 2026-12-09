const CLOUDINARY_UPLOAD_URL = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)([^?#]*)([?#].*)?$/i;
const TRANSFORMATION_SEGMENT = /^(?:a|ar|b|bo|c|co|d|e|fl|g|h|if|l|o|p|q|r|t|u|w|x|y|z|f)_/i;

export function getCloudinaryImageUrl(imageUrl, { width = 400 } = {}) {
  if (typeof imageUrl !== "string") return imageUrl;
  const match = imageUrl.match(CLOUDINARY_UPLOAD_URL);
  if (!match) return imageUrl;
  const requestedWidth = Number.isInteger(width) && width > 0 ? width : 400;

  const [, uploadUrl, imagePath, suffix = ""] = match;
  const segments = imagePath.split("/");
  const firstSegment = segments[0];
  if (TRANSFORMATION_SEGMENT.test(firstSegment)) {
    const retainedTransforms = firstSegment
      .split(",")
      .filter((transform) => !/^(?:w|q|f)_/i.test(transform));
    segments[0] = [...retainedTransforms, `w_${requestedWidth}`, "q_auto", "f_auto"].join(",");
  } else {
    segments.unshift(`w_${requestedWidth},q_auto,f_auto`);
  }

  return `${uploadUrl}${segments.join("/")}${suffix}`;
}
