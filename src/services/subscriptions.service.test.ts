import moment from 'moment';
import { 
  DATE_FORMAT,
  TODAYS_DATE
} from '../const';
import * as recipesRepository from '../repositories/recipes.repository';
import {
  recipes
} from '../data';
import {
	CombinationsAlgorithmInput
} from '../types';

import { subscriptionDTOStartingToday } from '../data/subscriptions';
import { getCombinationsAlgorithmInputs } from './subscriptions.service';

jest.mock('../repositories/recipes.repository', () => {
  const actualRecipesRepository = jest.requireActual('../repositories/recipes.repository');

  return {
    ...actualRecipesRepository,
    allRecipes: async () => {
      return await Promise.resolve(recipes);
    }
  }
});

describe('subscriptions service', () => {
  describe('getCombinationsAlgorithmInputs', () => {

    it('should create Combination Algorith Inputs', async () => {
      const TOMORROWS_DATE = moment(TODAYS_DATE).add(1, 'day').format(DATE_FORMAT);
      const recipeIdsByMeal = await recipesRepository.getRecipeIdsByMeal();

      const actuals:CombinationsAlgorithmInput = await getCombinationsAlgorithmInputs({
        from: TODAYS_DATE,
        to: TOMORROWS_DATE,
        recipeIdsByMeal,
        subscription: subscriptionDTOStartingToday
      });

			const { intersectingDates, dietDaysByDate, recipeIdsByMealByDate } = actuals;

			expect(intersectingDates).toHaveLength(2);
			expect(dietDaysByDate[intersectingDates[0]]).toBeDefined();
      expect(dietDaysByDate[intersectingDates[1]]).toBeDefined();
      expect(recipeIdsByMealByDate[intersectingDates[0]]).toBeDefined();
      expect(recipeIdsByMealByDate[intersectingDates[1]]).toBeDefined();
    });
  });
});
