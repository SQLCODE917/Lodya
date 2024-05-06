import * as RecipesRepository from '../repositories/recipes.repository';
import { DietDay, MealEnum, Recipe } from '../types';

import { removeRepetitionBetweenDaysRecipes } from './restrictions.service';

jest.mock('../repositories/recipes.repository');

const RECIPES:Record<string, Recipe> = {
  "1": {
    id: "1",
    title: "Recipe 1",
    nonRepeatableWithinMeals: [],
    nonRepeatableBetweenDays: ["NR1"],
    meal: ["LUNCH", "DINNER"]
  },
  "2": {
    id: "2",
    title: "Recipe 2",
    nonRepeatableWithinMeals: [],
    nonRepeatableBetweenDays: ["NR1"],
    meal: ["LUNCH"]
  }
};

describe('restrictions service', () => {
  describe('removeRepetitionBetweenDaysRecipes', () => {
    beforeAll(() => {
      const recipesByIdsSpy = jest.spyOn(RecipesRepository, 'recipesByIds');
      recipesByIdsSpy.mockImplementation((ids: string[]):Promise<Array<Recipe>> => {
        const resolvedRecipes = ids.map(id => RECIPES[id]);
        return Promise.resolve(resolvedRecipes);
      });
    });

    it('should filter out nonrepeatables from the recipe record', async () => {
      const lastDietDay:DietDay = {
        totalRecipes: 1,
        meals: {
          [MealEnum.BREAKFAST]: {
            totalRecipes: 0,
            recipeIds: []
          },
          [MealEnum.LUNCH]: {
            totalRecipes: 1,
            recipeIds: ["1"]
          },
          [MealEnum.DINNER]: {
            totalRecipes: 0,
            recipeIds: []
          },
          [MealEnum.SNACK]: {
            totalRecipes: 0,
            recipeIds: []
          },
          [MealEnum.DRINK]: {
            totalRecipes: 0,
            recipeIds: []
          },
        }
      };
      
      const recipeIdsByMeal = {
          [MealEnum.BREAKFAST]: ["1"],
          [MealEnum.LUNCH]: ["1"],
          [MealEnum.DINNER]: ["1"],
          [MealEnum.SNACK]: ["1"],
          [MealEnum.DRINK]: ["1"],
      };

      const actual = await removeRepetitionBetweenDaysRecipes({ lastDietDay, recipeIdsByMeal });
      const expected = {
          [MealEnum.BREAKFAST]: ["1"],
          [MealEnum.LUNCH]: [],
          [MealEnum.DINNER]: ["1"],
          [MealEnum.SNACK]: ["1"],
          [MealEnum.DRINK]: ["1"],
      };

      expect(actual).toEqual(expected);
    });
  });
});
