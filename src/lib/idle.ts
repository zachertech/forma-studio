// Background tabs and suspended laptops can resume with a large backlog of
// timers. A healthy sandbox should get a chance to post its pending events.
// Count foreground ticks without progress, not time spent suspended.
export function browserDeadline(expire: () => void) {
  let remaining = 12;
  const timer = setInterval(() => {
    if (!document.hidden && --remaining === 0) {
      clearInterval(timer);
      expire();
    }
  }, 1000);
  return {
    progress: () => {
      remaining = 12;
    },
    stop: () => clearInterval(timer),
  };
}
