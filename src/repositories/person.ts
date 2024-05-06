import { Person } from "../types";
import { customerStartingToday } from "../data";

export const allPersons = async (): Promise<Array<Person>> => {
  return await Promise.resolve([customerStartingToday]);
};

export const personById = async (id: string): Promise<Person> => {
  return await Promise.resolve(customerStartingToday);
};

export const personsByDateRange = async (from: Date, to: Date):Promise<Array<Person>> => {
  return await Promise.resolve([customerStartingToday]);
}
