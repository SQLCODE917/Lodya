import {
  customerStartingToday
} from '../data';

import {
  Person
} from '../types';

export type GetCustomersProps = {
  ids: Array<String>
}

export const getCustomers = async (props: GetCustomersProps): Promise<Record<string,Person>> => {
  return Promise.resolve({
    [customerStartingToday.id]: customerStartingToday
  });
}
