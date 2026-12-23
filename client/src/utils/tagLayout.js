const overlaps = (a, b) =>
  a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// Photos full of text have frames too close together for every tag to fit.
// Returns the indexes of the tags to hide, so no tag covers another. The first one stays.
export function crowdedTags(rects) {
  const shown = [];
  const hidden = new Set();
  rects.forEach((rect, index) => {
    if (shown.some((other) => overlaps(rect, other))) hidden.add(index);
    else shown.push(rect);
  });
  return hidden;
}

// Hides crowded tags now and whenever the photo changes size. Returns a cleanup function.
export function keepTagsReadable(container) {
  const update = () => {
    const tags = [...container.querySelectorAll(".box-tag")];
    const hidden = crowdedTags(tags.map((tag) => tag.getBoundingClientRect()));
    tags.forEach((tag, index) => tag.toggleAttribute("data-crowded", hidden.has(index)));
  };
  update();
  const observer = new ResizeObserver(update);
  observer.observe(container);
  return () => observer.disconnect();
}
