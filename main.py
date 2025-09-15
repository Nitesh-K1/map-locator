import numpy as np
import pandas as pd
df = pd.read_csv('Dataset.csv')
df_cleaned = df.drop(columns=['Address','Currency','Locality Verbose','Switch to order menu','Rating color','Rating text','Locality','Has Table booking','Has Online delivery','Is delivering now','Price range','Aggregate rating','Votes'])
np.random.seed(42)
df_cleaned['order_date'] = pd.to_datetime(np.random.choice(pd.date_range(start='2022-01-01', end='2024-12-31'), size=len(df_cleaned)))
df_cleaned['month'] = df_cleaned['order_date'].dt.month
df_cleaned['sales'] = np.random.randint(1000, 10000, size=len(df_cleaned))
df_cleaned['purchases'] = np.round(df_cleaned['sales'] * np.random.uniform(0.1, 0.5, size=len(df_cleaned)), 2)
df_cleaned['revenue'] = df_cleaned['sales'] - df_cleaned['purchases']
df_cleaned['expenditure'] = df_cleaned['purchases'] + np.random.uniform(1, 1.2, size=len(df_cleaned))
df_cleaned['profit'] = df_cleaned['sales'] - df_cleaned['expenditure']
df_cleaned = df_cleaned.groupby('City').apply(lambda x: x.sample(n=max(1, int(len(x)*0.1)), random_state=42)).reset_index(drop=True)
df_cleaned = df_cleaned.sort_values(by='Restaurant ID', ascending=True).reset_index(drop=True)
df_cleaned.to_csv('cleaned_sorted_dataset_with_sales.csv', index=False)
profit_per_restaurant = df_cleaned.groupby(['City','Restaurant Name'])['profit'].sum().reset_index()
profit_per_restaurant = profit_per_restaurant.sort_values(['City', 'profit'], ascending=[True, False])
highest_profit_restaurants = profit_per_restaurant.groupby('City').first().reset_index()
highest_profit_restaurants = highest_profit_restaurants.rename(columns={'Restaurant Name': 'Highest Profit', 'profit': 'Highest Profit Amount'})
lowest_profit_restaurants = profit_per_restaurant.groupby('City').last().reset_index()
lowest_profit_restaurants = lowest_profit_restaurants.rename(columns={'Restaurant Name': 'Lowest Profit', 'profit': 'Lowest Profit Amount'})
profit_summary = pd.merge(highest_profit_restaurants[['City', 'Highest Profit', 'Highest Profit Amount']],lowest_profit_restaurants[['City', 'Lowest Profit', 'Lowest Profit Amount']],on='City')
profit_summary.to_csv('profit_summary.csv', index=False)
