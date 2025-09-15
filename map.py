import folium
import pandas as pd
df = pd.read_csv('cleaned_sorted_dataset_with_sales.csv')
map_center = [df['Latitude'].mean(), df['Longitude'].mean()]
restaurant_map = folium.Map(location=map_center, zoom_start=5)
for idx, row in df.iterrows():
    folium.Marker(
        location=[row['Latitude'], row['Longitude']],
        radius=3,
        popup=(f"Restaurant Name: {row['Restaurant ID']}<br>"
               f"Name: {row['Restaurant Name']} | Sales: {row['sales']}<br>"
               f"City: {row['City']}<br>"
               f"Sales: {row['sales']}<br>"
               f"Purchases: {row['purchases']}<br>"
               f"Revenue: {row['revenue']}"),
        icon=folium.Icon(color='blue', icon='location', prefix='fa')
    ).add_to(restaurant_map)
restaurant_map.save('restaurant_map.html')