import cars from './cars.json';

// Body named in the address (?mobil=suv), by body type or id. Falls back to the first car.
export function carFromAddress() {
  const name = new URLSearchParams(location.search).get('mobil');
  return cars.find((c) => c.bodyType === name || c.id === name) ?? cars[0];
}
