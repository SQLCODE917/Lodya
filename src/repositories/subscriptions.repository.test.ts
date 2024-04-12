import { 
  CUSTOMER_STARTING_TODAY_ID,
  DIET_STARTING_TODAY_ID,
  THIRTY_DAYS_FROM_NOW,
  TODAYS_DATE
} from '../const';

import { customerStartingToday } from '../data';
import * as subscriptionsData from '../data/subscriptions';
import {Diet, Person, Subscription, SubscriptionDTO} from '../types';

import { GetCustomersProps, getCustomers } from './customers.repository';
import { getDiets } from './diets.repository';
import { getSubscriptions } from './subscriptions.repository';

jest.mock('./customers.repository');
jest.mock('./diets.repository');
jest.mock('../data/subscriptions',() => ({
  __esModule: true,
  subscriptionStartingToday: undefined
}));

const mockedGetCustomers = jest.mocked(getCustomers);
const mockedGetDiets = jest.mocked(getDiets);
// tsserver complains when `subscriptionStartingToday` gets 
const mockedSubscriptionsData = subscriptionsData as { subscriptionStartingToday: any };

const SUBSCRIPTION_STARTING_TODAY:Subscription = {
  customerId: CUSTOMER_STARTING_TODAY_ID,
  startDate: TODAYS_DATE,
  endDate: THIRTY_DAYS_FROM_NOW,
  dietId: DIET_STARTING_TODAY_ID
};

const DIET_STARTING_TODAY:Diet = {
  id: DIET_STARTING_TODAY_ID,
  title: "Diet starting today",
  duration: 30,
  dietDays: []
};

describe("Subscriptions Repository", () => {
  describe("getSubscriptions", () => {
    it.todo('should error out if no subscriptions are returned');

    it('should error out if the subscription customer ID does not belong to a person', async () => {
      mockedSubscriptionsData.subscriptionStartingToday = {
        customerId: "DOES NOT EXIST",
      };
      mockedGetCustomers.mockImplementation((props:GetCustomersProps) => Promise.resolve({}));
      await expect(
        getSubscriptions({ date: TODAYS_DATE })
      ).rejects.toEqual(new Error('Strange state - expected customer DOES NOT EXIST to exist'));
    });

    it('should error out if the diet ID does not resolve to a diet', async () => {
      mockedSubscriptionsData.subscriptionStartingToday = SUBSCRIPTION_STARTING_TODAY;
      mockedGetCustomers.mockResolvedValueOnce({
        [customerStartingToday.id]: customerStartingToday
      });
      mockedGetDiets.mockResolvedValueOnce({});

      await expect(
        getSubscriptions({ date: TODAYS_DATE })
      ).rejects.toEqual(new Error(`Strange state - expected diet ${DIET_STARTING_TODAY_ID} to exist`));
    });

    it('should return an enriched DTO', async () => {
      mockedSubscriptionsData.subscriptionStartingToday = SUBSCRIPTION_STARTING_TODAY;
      mockedGetCustomers.mockResolvedValueOnce({
        [customerStartingToday.id]: customerStartingToday
      });
      mockedGetDiets.mockResolvedValueOnce({
        [DIET_STARTING_TODAY.id]: DIET_STARTING_TODAY
      });

      const dto:SubscriptionDTO = {
        customerName: customerStartingToday.name,
        startDate: SUBSCRIPTION_STARTING_TODAY.startDate,
        endDate: SUBSCRIPTION_STARTING_TODAY.endDate,
        diet: {
          title: DIET_STARTING_TODAY.title,
          dietDays: DIET_STARTING_TODAY.dietDays
        },
        customerRestrictions: customerStartingToday.restrictions
      };
      await expect(
        getSubscriptions({ date: TODAYS_DATE })
      ).resolves.toEqual([dto]);
    });
  });
});
