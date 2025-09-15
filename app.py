from flask import Flask, render_template
import pandas as pd
import folium

app = Flask(__name__)

@app.route('/')
def index():
    df = pd.read_csv('cleaned_sorted_dataset_with_sales.csv')
    map_center = [df['Latitude'].mean(), df['Longitude'].mean()]
    restaurant_map = folium.Map(location=map_center, zoom_start=5)
    for idx, row in df.iterrows():
        folium.Marker(
            location=[row['Latitude'], row['Longitude']],
            popup=(f"Restaurant Name: {row['Restaurant ID']}<br>"
                   f"Name: {row['Restaurant Name']} | Sales: {row['sales']}<br>"
                   f"City: {row['City']}<br>"
                   f"Sales: {row['sales']}<br>"
                   f"Purchases: {row['purchases']}<br>"
                   f"Revenue: {row['revenue']}"),
            icon=folium.Icon(color='blue', icon='location', prefix='fa')
        ).add_to(restaurant_map)
    restaurant_map.save('templates/restaurant_map.html')
    return render_template('restaurant_map.html')

@app.route('/map')
def map_page():
    return render_template('map.html')

@app.route('/show_csv')
def show_csv():
    df = pd.read_csv("dataset/cleaned_sorted_dataset_with_sales.csv")
    return render_template('show_csv.html', tables=[df.to_html(classes='data', index=False, border=1)])
if __name__ == '__main__':
    app.run(debug=True)
