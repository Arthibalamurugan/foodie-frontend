import test from "node:test";
import assert from "node:assert/strict";
import { getCloudinaryImageUrl } from "../src/utils/cloudinaryImage.js";

test("adds responsive delivery transforms only to Cloudinary image URLs", () => {
  assert.equal(
    getCloudinaryImageUrl("https://res.cloudinary.com/demo/image/upload/v1234/menu/item.jpg"),
    "https://res.cloudinary.com/demo/image/upload/w_400,q_auto,f_auto/v1234/menu/item.jpg",
  );
  assert.equal(
    getCloudinaryImageUrl("https://images.example.com/menu/item.jpg"),
    "https://images.example.com/menu/item.jpg",
  );
});

test("replaces existing Cloudinary size, quality, and format transforms", () => {
  assert.equal(
    getCloudinaryImageUrl("https://res.cloudinary.com/demo/image/upload/c_fill,w_800,q_90,f_jpg/v1234/item.jpg?x=1"),
    "https://res.cloudinary.com/demo/image/upload/c_fill,w_400,q_auto,f_auto/v1234/item.jpg?x=1",
  );
});

test("accepts a requested width while preserving the 400 pixel default", () => {
  const source = "https://res.cloudinary.com/demo/image/upload/c_fill,w_800,q_90,f_jpg/v1234/item.jpg";
  assert.equal(
    getCloudinaryImageUrl(source, { width: 900 }),
    "https://res.cloudinary.com/demo/image/upload/c_fill,w_900,q_auto,f_auto/v1234/item.jpg",
  );
  assert.equal(
    getCloudinaryImageUrl("https://res.cloudinary.com/demo/image/upload/v1234/item.jpg"),
    "https://res.cloudinary.com/demo/image/upload/w_400,q_auto,f_auto/v1234/item.jpg",
  );
  assert.equal(
    getCloudinaryImageUrl("https://images.unsplash.com/photo-123?auto=format&w=1000", { width: 900 }),
    "https://images.unsplash.com/photo-123?auto=format&w=1000",
  );
});
