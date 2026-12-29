importScripts('chess-engine.js');
self.onmessage = ({ data }) => {
  try {
    const result = ClockChess.analyze(data.position, data.options);
    self.postMessage({ id: data.id, result });
  } catch (error) {
    self.postMessage({ id: data.id, error: String(error.message || error) });
  }
};
