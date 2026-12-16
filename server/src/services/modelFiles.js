import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";

export const directory = new URL("../../local-models/", import.meta.url);
export const models = {
  face: {
    folder: "face_detection_yunet", file: "face_detection_yunet_2023mar.onnx",
    size: 232589, sha: "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4",
  },
  person: {
    folder: "object_detection_yolox", file: "object_detection_yolox_2022nov.onnx",
    size: 35858002, sha: "c5c2d13e59ae883e6af3b45daea64af4833a4951c92d116ec270d9ddbe998063",
  },
};

export async function verifiedBytes(model, path = new URL(model.file, directory)) {
  const bytes = await readFile(path);
  if (bytes.length !== model.size || createHash("sha256").update(bytes).digest("hex") !== model.sha)
    throw Error("Model integrity check failed");
  return bytes;
}
