// Shared between the hall's 3D loop and the close-up panel.
export const newView = () => ({
  on: false,
  index: 0,
  yaw: 0.7,
  pitch: 0.2,
  zoom: 7,
  wall: "To match",
  lights: true,
  touched: 0,
});
export type View = ReturnType<typeof newView>;
