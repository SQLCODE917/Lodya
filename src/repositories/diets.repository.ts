import { dietStartingToday } from '../data/subscriptions';

import { Diet } from '../types';

export type GetDietsProps = {
  ids: Array<String>
};

export const getDiets = async (props: GetDietsProps): Promise<Record<string,Diet>> => {
  return Promise.resolve({
    [dietStartingToday.id]: dietStartingToday
  });
}
