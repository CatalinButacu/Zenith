import React, { useEffect, useState } from 'react';
import { MapContainer, Pane, Rectangle, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: markerIcon,
    shadowUrl: markerShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

const WORLD = [[-85, -180], [85, 180]];
const TINT_STYLE = { stroke: false, fillColor: '#1d4ed8', fillOpacity: 1 };

const ChangeView = ({ center }) => {
    const map = useMap();
    useEffect(() => {
        if (center) map.setView([center.lat, center.lng]);
    }, [center]);
    return null;
};

const MapEvents = ({ onMouseMove, onMouseLeave }) => {
    useMapEvents({
        mousemove: (e) => {
            onMouseMove({ lat: e.latlng.lat, lng: e.latlng.lng, x: e.containerPoint.x, y: e.containerPoint.y });
        },
        mouseout: () => {
            onMouseLeave();
        }
    });
    return null;
};

const Map = ({ center, onMouseMove, onMouseLeave, children }) => {
    // Draws outside the visible part too, so no edge shows while the map moves.
    const [tintRenderer] = useState(() => L.svg({ padding: 1, pane: 'tint' }));
    return (
        <main className="map-container" style={{ position: 'relative' }}>
            <MapContainer
                center={[center.lat, center.lng]}
                zoom={14}
                scrollWheelZoom={true}
                style={{ height: '100%', width: '100%' }}
                zoomControl={false}
            >
                <TileLayer
                    attribution='<a href="https://www.cyclosm.org">CyclOSM</a> | &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                    url="https://{s}.tile-cyclosm.openstreetmap.fr/cyclosm/{z}/{x}/{y}.png"
                    maxZoom={20}
                    className="dark-tiles"
                />
                {/* Tints the tiles only. The pane is above the tiles and below the routes. */}
                <Pane name="tint" className="map-tint" style={{ zIndex: 250 }}>
                    <Rectangle bounds={WORLD} renderer={tintRenderer} pathOptions={TINT_STYLE} interactive={false} />
                </Pane>
                <ChangeView center={center} />
                <MapEvents onMouseMove={onMouseMove} onMouseLeave={onMouseLeave} />
                {children}
            </MapContainer>
        </main>
    );
};

export default Map;
