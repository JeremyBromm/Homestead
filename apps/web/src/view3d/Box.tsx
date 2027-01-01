export function Box({
  size,
  at,
  color,
}: {
  size: [number, number, number];
  at: [number, number, number];
  color: string;
}) {
  return (
    <mesh position={at}>
      <boxGeometry args={size} />
      <meshLambertMaterial color={color} />
    </mesh>
  );
}
