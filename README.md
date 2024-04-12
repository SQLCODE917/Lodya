# Lodya
## Monthly dietary meal planning for multiple people

### Build and Run

```
npm run build
npm run dev
```

### Swagger Doc

http://localhost:8000/docs/

### Project Structure

## Directories

**routes** - matches route URLs to controllers, performs validation, converts validation and controller results to HTTP responses

**controllers** - get request data from routes and convert them to response data or errors by calling repositories and services

**repositories** - database queries

**services** - business logic

**types** - typescript type definitions

**data** - hardcoded JSON data for development and unit testing

**const** - all constants

## Unit Tests

Every directory that contains files worth testing also contains unit test suites in files sharing the same base name root and test file suffix

### Design Decisions

For every day we are planning,
For ever customer we have that day,
We need to get all possible combinations of recipes that could make up a meal ([nCr](../blob/master/src/services/core/ncr.ts)),
and then we need to get all possible combinations of meals that could make up a diet day ([cartesian product](../blob/master/src/services/core/cartesianProduct.ts)).
It is the [dietDay service](../blob/master/services/dietDay.service.ts), `getAllDietDayCombinations` function that,
given a base diet day object and a map of recipe ids by meal,
create all possible diet days.

The diet can restrict a customer from having a category of dish two days in a row.
It can also restrict a customer from having a category of dish more than once on the same day.
Which particular categories mark a dish for this kind of restriction are stored in a Recipe's `nonRepeatableWithinMeals` and `nonRepeatableBetweenDays` properties.
To enforce the `nonRepeatableBetweenDays` restriction, we simply filter out the recipe ids from the map before it is used in the dietDay service.
The logic for this is in the [restrictions service](../blob/master/services/restrictions.service.ts), `removeRepetitionBetweenDaysRecipes` function.

In order to feed the Filtering Logic with all previously created Meal Plans and Customer Preferences easily, we create the `Subscription` object.
This object is a "DTO" - it contains IDs that are mapped to underlying DB tables
The `customerId` is used to resolve the `customerRestrictions` object
The `dietId` is used to resolve the `diet` object - a history of all the meals made as part of that subscription, represented as an Array of `DietDay`s

The DTO architecture, illustrated by the `Subscription`:

1. Subscription Repository defines the getter for SubscriptionDTOs (by start and end dates)
2. The getter gets the Subscription object and maps the customerId and dietId to their data by invoking the Customer and Diet Repositories
3. The Subscription getter creates and returns the SubscriptionDTO, an object enriched with customer restrictions and the meals hsitory
