/**
 * TypeScript's definition for Object.entries loses key type info by returning them all as Strings
 * entries Returns an array of key/values of the enumerable properties of an object
 */
function entries<T>(o: T): [keyof T, T[keyof T]][] {
  //@ts-ignore "No overload matches this call" on o
  return Object.entries(o) as unknown as [keyof T, T[keyof T]][];
}

export { entries };
