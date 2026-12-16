import { mkdir, rename, writeFile } from "node:fs/promises";
import { directory, models, verifiedBytes } from "../src/services/modelFiles.js";

const revision = "48b10fa505aeb51fbd127fc60a5c660040e823b7";
await mkdir(directory, { recursive: true });
for (const model of Object.values(models)) {
  try {
    await verifiedBytes(model);
  } catch (err) {
    if (err.code !== "ENOENT") throw err;
    const url = "https://media.githubusercontent.com/media/opencv/opencv_zoo/" +
      revision + "/models/" + model.folder + "/" + model.file;
    const response = await fetch(url, { signal: AbortSignal.timeout(120000) });
    if (!response.ok) throw Error("Model download HTTP " + response.status);
    const tmp = new URL(model.file + ".part", directory);
    await writeFile(tmp, new Uint8Array(await response.arrayBuffer()));
    await verifiedBytes(model, tmp);
    await rename(tmp, new URL(model.file, directory));
  }
  console.log(model.file, model.size, "SHA-256 verified");
}
