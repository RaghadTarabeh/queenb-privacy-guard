export default class RGB {
  constructor(r = 0, g = 0, b = 0) {
    this.r = r;
    this.g = g;
    this.b = b;
  }

  add(r, g, b) {
    this.r += r;
    this.g += g;
    this.b += b;
  }

  average(count) {
    return new RGB(this.r / count, this.g / count, this.b / count);
  }

  static averageSquare(imageData, centerX, centerY, size) {
    if (!Number.isInteger(size) || size < 1 || size % 2 === 0) {
      throw new RangeError("Size must be a positive odd number");
    }

    const radius = Math.floor(size / 2);
    const left = Math.max(0, centerX - radius);
    const right = Math.min(imageData.width - 1, centerX + radius);
    const top = Math.max(0, centerY - radius);
    const bottom = Math.min(imageData.height - 1, centerY + radius);
    const sum = new RGB();
    let count = 0;

    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const index = (y * imageData.width + x) * 4;
        sum.add(imageData.data[index], imageData.data[index + 1], imageData.data[index + 2]);
        count++;
      }
    }

    return sum.average(count);
  }
}
