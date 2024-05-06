import { 
  CUSTOMER_STARTING_TODAY_ID,
  DIET_STARTING_TODAY_ID,
  THIRTY_DAYS_FROM_NOW,
  TODAYS_DATE
} from '../const';

import { customerStartingToday } from '../data';
import * as subscriptionsData from '../data/subscriptions';
import {Diet, Subscription, SubscriptionDTO} from '../types';

import * as CustomersRepository from './customers.repository';
import { GetCustomersProps } from './customers.repository';
import * as DietsRepository from './diets.repository';
import { getSubscriptions } from './subscriptions.repository';

jest.mock('./customers.repository');
jest.mock('./diets.repository');
jest.mock('../data/subscriptions',() => ({
  __esModule: true,
  subscriptionStartingToday: undefined
}));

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

let getCustomersSpy:ReturnType<typeof jest.spyOn>;
let getDietsSpy:ReturnType<typeof jest.spyOn>;

describe("Subscriptions Repository", () => {
  beforeAll(() => {
    getCustomersSpy = jest.spyOn(CustomersRepository, 'getCustomers');
    getDietsSpy = jest.spyOn(DietsRepository, 'getDiets');
  });

  describe("getSubscriptions", () => {
    it.todo('should error out if no subscriptions are returned');

    it('should error out if the subscription customer ID does not belong to a person', async () => {
      mockedSubscriptionsData.subscriptionStartingToday = {
        customerId: "DOES NOT EXIST",
      };
      getCustomersSpy.mockImplementation((props:GetCustomersProps) => Promise.resolve({}));
      await expect(
        getSubscriptions({ date: TODAYS_DATE })
      ).rejects.toEqual(new Error('Strange state - expected customer DOES NOT EXIST to exist'));
    });

    it('should error out if the diet ID does not resolve to a diet', async () => {
      mockedSubscriptionsData.subscriptionStartingToday = SUBSCRIPTION_STARTING_TODAY;
      getCustomersSpy.mockResolvedValueOnce({
        [customerStartingToday.id]: customerStartingToday
      });
      getDietsSpy.mockResolvedValueOnce({});

      await expect(
        getSubscriptions({ date: TODAYS_DATE })
      ).rejects.toEqual(new Error(`Strange state - expected diet ${DIET_STARTING_TODAY_ID} to exist`));
    });

    it('should return an enriched DTO', async () => {
      mockedSubscriptionsData.subscriptionStartingToday = SUBSCRIPTION_STARTING_TODAY;
      getCustomersSpy.mockResolvedValueOnce({
        [customerStartingToday.id]: customerStartingToday
      });
      getDietsSpy.mockResolvedValueOnce({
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
