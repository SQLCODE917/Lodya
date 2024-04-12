import { getCustomers } from './customers.repository';
import { getDiets } from './diets.repository';

import {
  subscriptionStartingToday
} from '../data/subscriptions';

import {
  Diet,
  Person,
  Subscription,
  SubscriptionDTO
} from '../types';

export type GetSubscriptionsProps = {
  date: string;
}
export const getSubscriptions = async (props: GetSubscriptionsProps):Promise<Array<SubscriptionDTO>> => {
  console.log(`\nsubscriptions.repository::getSubscriptions({ date: "${props.date}" })`);
  // query the DB for Subscriptions active on the passed in date
  const subscriptions:Array<Subscription> = await Promise.resolve([subscriptionStartingToday]);
  if(!subscriptions || !subscriptions.length) {
    throw new Error(`Strange state - no subscriptions for ${props.date}`);
  }
  
  const customerIds:Array<String> = subscriptions.map(subscription => subscription.customerId);
  const customersMap:Record<string, Person> = await getCustomers({ ids: customerIds });

  const dietIds:Array<String> = subscriptions.map(subscription => subscription.dietId);
  const dietsMap:Record<string, Diet> = await getDiets({ ids: dietIds });

  const subscriptionDTOs = subscriptions.map((subscription:Subscription) => {
    const { customerId, dietId } = subscription;
    const customer:Person = customersMap[customerId];
    if (!customer) {
      throw new Error(`Strange state - expected customer ${customerId} to exist`);
    }
    const diet:Diet = dietsMap[dietId];
    if (!diet) {
      throw new Error(`Strange state - expected diet ${dietId} to exist`);
    }

    const dto:SubscriptionDTO = {
      customerName: customer.name,
      startDate: subscription.startDate,
      endDate: subscription.endDate,
      diet: {
        title: diet.title,
        dietDays: diet.dietDays
      },
      customerRestrictions: customer.restrictions,
    };
    return dto;
  });

  return subscriptionDTOs;
}
