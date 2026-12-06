// A freight platform shares the student's one-way landing and rider-carry code.
// Its metal deck is permanent. Only the motor wire consumes ink.
import { TS, clamp, lerp } from './engine.js?v=v0.7.10';
const centre = n => (n + .5) * TS;

function nearestDock(car, x, y) {
  let nearest = 0, distance = Infinity;
  for (let i = 0; i <= car.furthest; i++) {
    const dock = car.stops[i], d = Math.hypot(x - dock.x, y - dock.y);
    if (d < distance) { nearest = i; distance = d; }
  }
  return nearest;
}
function position(car) {
  const index = Math.min(Math.floor(car.progress), car.stops.length - 2);
  const u = car.progress - index, start = car.stops[index], end = car.stops[index + 1];
  car.x = lerp(start.x, end.x, u); car.y = lerp(start.y, end.y, u);
  car.a.x = car.ax = car.x - 24; car.b.x = car.bx = car.x + 24;
  car.a.y = car.ay = car.b.y = car.by = car.y;
}
export function freightCar(spec, room, saved, spawn) {
  const stops = spec.stops.map(([x,y]) => ({ x: centre(x), y: centre(y) }));
  const memory = 'dock:' + room.id + ':' + spec.key;
  const furthest = clamp(Number.isInteger(saved[memory]) ? saved[memory] : 0, 0, stops.length - 1);
  const motors = spec.motors.map(id => {
    const pin = room.pin[id]; pin.motor = true; return pin;
  });
  const car = { carrier: true, slope: 0, a: {}, b: {}, stops, motors, memory, furthest,
    flags: spec.flags || [], direction: 0, speed: spec.speed || 1.38 };
  car.progress = nearestDock(car, spawn.x, spawn.y);
  position(car);
  return car;
}
export function moveCar(car, player, dt, docked) {
  car.oldAx = car.a.prevX = car.ax; car.oldAy = car.a.prevY = car.ay;
  car.oldBx = car.b.prevX = car.bx; car.oldBy = car.b.prevY = car.by;
  const riding = player.ride === car;
  const leg = Math.floor(car.progress);
  let target = car.progress;
  if (riding) {
    if (car.motors[leg]?.powered) target = leg + 1;
  } else target = nearestDock(car, player.x, player.y);
  car.direction = Math.sign(target - car.progress);
  if (!car.direction) return;
  const segment = car.direction > 0 ? leg : Math.ceil(car.progress) - 1;
  const a = car.stops[segment], b = car.stops[segment + 1];
  const distance = Math.hypot(a.x - b.x, a.y - b.y);
  const step = (riding ? car.speed : car.speed * 1.45) * dt / distance;
  car.progress += car.direction * Math.min(Math.abs(target - car.progress), step);
  if (Math.abs(car.progress - target) < .0001) car.progress = target;
  position(car);
  if (riding && car.progress === target) {
    car.furthest = Math.max(car.furthest,target);
    docked(car, target);
  }
}
