import {
  NullDietDay
} from '../data';

import {
  TODAYS_DATE,
  THIRTY_DAYS_FROM_NOW,
  CUSTOMER_STARTING_TODAY_ID,
  DIET_STARTING_TODAY_ID,
} from '../const';
import { 
  Diet,
  Subscription
} from '../types';

export const subscriptionStartingToday: Subscription = {
  customerId: CUSTOMER_STARTING_TODAY_ID,
  startDate: TODAYS_DATE,
  endDate: THIRTY_DAYS_FROM_NOW,
  dietId: DIET_STARTING_TODAY_ID
};

export const dietStartingToday: Diet = {
  id: DIET_STARTING_TODAY_ID,
  title: "30 Day Diet Starting Today",
  duration: 30,
  dietDays: [
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
    NullDietDay,
  ]
}
