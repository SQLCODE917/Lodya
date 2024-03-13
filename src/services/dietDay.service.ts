import { DietDay, Meal, MealEnum, Recipe } from '../types';
import { getAllCombinations } from '../core/ncr';

export type GetAllDietDayCombinationsProps = {
  dietDay: DietDay,
  recipeIdsByMeal: Record<Meal, Array<string>>
}

function getAllDietDayCombinations({ dietDay, recipeIdsByMeal }: GetAllDietDayCombinationsProps): Array<DietDay> {
  const allMealCombinations: Partial<Record<Meal, Array<Array<Recipe>>>> = {};
  for (const meal in MealEnum) {
    const { totalRecipes, recipeIds} = dietDay.meals[meal];
    const numberOfRecipesToFill = totalRecipes - recipeIds.length;
    if (numberOfRecipesToFill > 0) {
      const recipeIdsArray:string[] = recipeIdsByMeal[meal];
      const mealCombinations = getAllCombinations({ array: recipeIdsArray, length: numberOfRecipesToFill}).map(fillerRecipeIds => [...recipeIds, ...fillerRecipeIds]);
      allMealCombinations[meal] = mealCombinations;
    } else {
      allMealCombinations[meal] = [recipeIds];
    }
  } 
}

export {
  getAllDietDayCombinations
}
